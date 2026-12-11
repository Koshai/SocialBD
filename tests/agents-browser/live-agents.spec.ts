import { createRequire } from "node:module";
import path from "node:path";
import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { memberA, orgA, orgB, ownerA, ownerB } from "../fixtures/cs01-ids";
import { expect, test } from "../e2e/harness";

const { Pool } = createRequire(path.resolve("packages/db/package.json"))("pg");
const shots = path.resolve("test-results/la01a-r2-agents");

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await mkdir(shots, { recursive: true });
});

function pool() {
  return new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
}

async function membership(userId: string, organizationId: string) {
  const db = pool();
  try {
    const role = await db.query(
      "select role from member where user_id = $1 and organization_id = $2",
      [userId, organizationId],
    );
    const count = await db.query(
      "select count(*)::int as count from member where organization_id = $1",
      [organizationId],
    );
    return { role: role.rows[0]?.role as string | undefined, members: count.rows[0].count as number };
  } finally {
    await db.end();
  }
}

async function insertPage(organizationId: string, provider: string, name: string) {
  const id = randomUUID();
  const db = pool();
  try {
    await db.query(
      `insert into connected_account (
        id, organization_id, platform, provider_account_id, display_name, username,
        picture_url, access_token, token_expires_at, scopes, status, created_at, updated_at
      ) values ($1, $2, 'facebook_page', $3, $4, null, null, 'fixture-not-a-token', null, null, 'active', now(), now())`,
      [id, organizationId, provider, name],
    );
  } finally {
    await db.end();
  }
  return id;
}

async function agentRow(accountId: string) {
  const db = pool();
  try {
    const result = await db.query(
      "select id, name, enabled, system_prompt from reply_agent where connected_account_id = $1",
      [accountId],
    );
    return result.rows[0] as { id: string; name: string; enabled: boolean; system_prompt: string } | undefined;
  } finally {
    await db.end();
  }
}

async function openAgents(
  browser: import("@playwright/test").Browser,
  storage: string,
  organizationId: string,
  userId: string,
  role: string,
) {
  const context = await browser.newContext({ storageState: storage, viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  await page.goto("/dashboard");
  const switcher = page.locator(`select:has(option[value="${organizationId}"])`).first();
  await expect(switcher).toHaveValue(organizationId);
  await expect(async () => {
    await page.goto("/dashboard/agents");
    expect(page.url()).toContain("/dashboard/agents");
  }).toPass({ timeout: 15_000 });
  const workspace = page.locator(`select:has(option[value="${organizationId}"])`).first();
  await expect(workspace).toHaveValue(organizationId);
  const found = await membership(userId, organizationId);
  expect(found.role).toBe(role);
  return { context, page, found };
}

async function fillAgent(page: import("@playwright/test").Page, channelName: string, name: string, prompt: string) {
  const channel = page.locator("select").filter({
    has: page.locator("option", { hasText: `Facebook Page — ${channelName}` }),
  });
  await channel.selectOption({ label: `Facebook Page — ${channelName}` });
  await page.getByLabel("Agent name").fill(name);
  await page.getByLabel("System prompt").fill(prompt);
  await page.getByRole("button", { name: "Save agent" }).click();
  await expect(page.getByText(/Agent saved/).first()).toBeVisible();
}

test("feature-enabled build serves the agents screen", async ({ browser }) => {
  const { context, page } = await openAgents(browser, "tests/.auth/owner-a.json", orgA.id, ownerA.id, "owner");
  await expect(page.getByRole("heading", { name: "Reply agents" })).toBeVisible();
  const listed = await page.request.get("/api/agents");
  expect(listed.status()).toBe(200);
  await context.close();
});

test("owner and admin can manage agents; a member cannot", async ({ browser }) => {
  const provider = `browser-${randomUUID()}`;
  const ownerAccount = await insertPage(orgA.id, provider, "Owner page");
  const adminAccount = await insertPage(orgA.id, `admin-${randomUUID()}`, "Admin page");
  const db = pool();
  try {
    const owner = await openAgents(browser, "tests/.auth/owner-a.json", orgA.id, ownerA.id, "owner");
    expect(owner.found.members).toBeGreaterThan(1);
    await fillAgent(owner.page, "Owner page", "Owner agent", "owner prompt");
    await owner.page.getByRole("button", { name: "Edit" }).click();
    await owner.page.getByLabel("Agent name").fill("Owner agent edited");
    await owner.page.getByRole("button", { name: "Save agent" }).click();
    await expect(owner.page.getByText("Owner agent edited")).toBeVisible();
    await owner.page.getByRole("button", { name: "Enable" }).click();
    await expect.poll(async () => (await agentRow(ownerAccount))?.enabled).toBe(true);
    await owner.page.getByRole("button", { name: "Disable" }).click();
    await expect.poll(async () => (await agentRow(ownerAccount))?.enabled).toBe(false);
    const saved = await agentRow(ownerAccount);
    expect(saved?.name).toBe("Owner agent edited");
    expect(saved?.system_prompt).toBe("owner prompt");
    await owner.context.close();

    await db.query("update member set role = 'admin' where id = 'cs01-member-member-a'");
    const admin = await openAgents(browser, "tests/.auth/member-a.json", orgA.id, memberA.id, "admin");
    await fillAgent(admin.page, "Admin page", "Admin agent", "admin prompt");
    const adminCard = () => admin.page.locator("li").filter({ hasText: "Admin agent" });
    await adminCard().getByRole("button", { name: "Edit" }).click();
    await admin.page.getByLabel("Agent name").fill("Admin agent edited");
    await admin.page.getByRole("button", { name: "Save agent" }).click();
    await adminCard().getByRole("button", { name: "Enable" }).click();
    await expect.poll(async () => (await agentRow(adminAccount))?.enabled).toBe(true);
    await admin.page.locator("li").filter({ hasText: "Admin agent edited" }).getByRole("button", { name: "Disable" }).click();
    await expect.poll(async () => (await agentRow(adminAccount))?.enabled).toBe(false);
    admin.page.once("dialog", (dialog) => dialog.accept());
    await admin.page.locator("li").filter({ hasText: "Admin agent edited" }).getByRole("button", { name: "Delete" }).click();
    await expect.poll(async () => agentRow(adminAccount)).toBeUndefined();
    await admin.page.screenshot({ path: path.join(shots, "admin-desktop-en-light.png") });
    await admin.context.close();

    await db.query("update member set role = 'member' where id = 'cs01-member-member-a'");
    const member = await openAgents(browser, "tests/.auth/member-a.json", orgA.id, memberA.id, "member");
    expect(member.found.members).toBeGreaterThan(1);
    await expect(member.page.getByRole("status")).toContainText("Only an owner or admin");
    await member.page.getByRole("button", { name: "Edit" }).click();
    await expect(member.page.getByLabel("System prompt")).toHaveValue("owner prompt");
    await expect(member.page.getByRole("button", { name: "Save agent" })).toBeDisabled();
    await expect(member.page.getByRole("button", { name: "Enable" })).toBeDisabled();
    await expect(member.page.getByRole("button", { name: "Delete" })).toBeDisabled();
    const before = await agentRow(ownerAccount);
    for (const [method, url, data] of [
      ["POST", "/api/agents", { connectedAccountId: ownerAccount, systemPrompt: "changed", role: "owner" }],
      ["PATCH", `/api/agents/${before?.id}`, { enabled: true, organizationId: orgB.id }],
      ["DELETE", `/api/agents/${before?.id}`, undefined],
    ] as const) {
      const response = await member.page.request.fetch(url, { method, data });
      expect(response.status()).toBe(403);
    }
    expect(await agentRow(ownerAccount)).toMatchObject({
      name: before?.name,
      enabled: before?.enabled,
      system_prompt: before?.system_prompt,
    });

    const prompt = member.page.getByLabel("System prompt");
    await prompt.scrollIntoViewIfNeeded();
    const box = await prompt.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThan(20);
    await member.context.close();

    const ownerDelete = await openAgents(browser, "tests/.auth/owner-a.json", orgA.id, ownerA.id, "owner");
    ownerDelete.page.once("dialog", (dialog) => dialog.accept());
    await ownerDelete.page.locator("li").filter({ hasText: "Owner agent edited" }).getByRole("button", { name: "Delete" }).click();
    await expect.poll(async () => agentRow(ownerAccount)).toBeUndefined();
    await ownerDelete.context.close();
  } finally {
    await db.query("update member set role = 'member' where id = 'cs01-member-member-a'");
    await db.query("delete from reply_agent where connected_account_id = any($1::text[])", [[ownerAccount, adminAccount]]);
    await db.query("delete from connected_account where id = any($1::text[])", [[ownerAccount, adminAccount]]);
    await db.end();
  }
});

test("captures owner and member views and checks keyboard reach", async ({ browser }) => {
  const account = await insertPage(orgA.id, `shot-${randomUUID()}`, "Shot page");
  const db = pool();
  try {
    await db.query(
      `insert into reply_agent (
        id, organization_id, connected_account_id, name, system_prompt, language, tone,
        reply_messenger, reply_comments, require_mention, enabled, created_at, updated_at
      ) values ($1, $2, $3, 'Visible agent', 'visible prompt', 'en', 'friendly', true, true, false, false, now(), now())`,
      [randomUUID(), orgA.id, account],
    );
    for (const role of ["owner", "member"] as const) {
      const storage = role === "owner" ? "tests/.auth/owner-a.json" : "tests/.auth/member-a.json";
      const userId = role === "owner" ? ownerA.id : memberA.id;
      for (const viewport of [
        { name: "desktop", width: 1280, height: 720 },
        { name: "mobile", width: 390, height: 844 },
      ]) {
        for (const locale of ["en", "bn"] as const) {
          for (const theme of ["light", "dark"] as const) {
            const context = await browser.newContext({
              storageState: storage,
              viewport,
              colorScheme: theme,
            });
            await context.addCookies([
              { name: "socialbd-locale", value: locale, url: "http://127.0.0.1:3011" },
              { name: "socialbd-theme", value: theme, url: "http://127.0.0.1:3011" },
            ]);
            const page = await context.newPage();
            await page.goto("/dashboard/agents");
            await expect(
              page.locator("select").filter({ has: page.locator(`option[value="${orgA.id}"]`) }).first(),
            ).toHaveValue(orgA.id);
            expect((await membership(userId, orgA.id)).role).toBe(role);
            await expect(page.locator("html")).toHaveAttribute("lang", locale);
            await page.getByRole("button", { name: locale === "bn" ? "এডিট" : "Edit" }).click();
            const prompt = page.locator("textarea").first();
            await prompt.scrollIntoViewIfNeeded();
            expect(await prompt.boundingBox()).not.toBeNull();
            const scrolled = await page.evaluate(() => {
              const field = document.querySelector("textarea");
              if (!field) return false;
              field.scrollIntoView({ block: "center" });
              const rect = field.getBoundingClientRect();
              return rect.top >= 0 && rect.bottom <= window.innerHeight;
            });
            expect(scrolled).toBe(true);
            if (role === "member") {
              await expect(page.getByRole("status")).toBeVisible();
            }
            await page.screenshot({
              path: path.join(shots, `${role}-${viewport.name}-${locale}-${theme}.png`),
              fullPage: true,
            });
            await context.close();
          }
        }
      }
    }
    const owner = await openAgents(browser, "tests/.auth/owner-a.json", orgA.id, ownerA.id, "owner");
    await owner.page.getByRole("button", { name: "Save agent" }).focus();
    await expect(owner.page.getByRole("button", { name: "Save agent" })).toBeFocused();
    await owner.context.close();
  } finally {
    await db.query("delete from reply_agent where connected_account_id = $1", [account]);
    await db.query("delete from connected_account where id = $1", [account]);
    await db.end();
  }
});

test("a sole member still cannot mutate, and a second workspace cannot take the channel", async ({ browser }) => {
  const db = pool();
  const provider = `shared-${randomUUID()}`;
  const accountA = await insertPage(orgA.id, provider, "Shared A");
  const accountB = await insertPage(orgB.id, provider, "Shared B");
  try {
    await db.query("delete from member where id = 'cs01-member-owner-a-b'");
    await db.query("update member set role = 'member' where id = 'cs01-member-owner-b'");
    const sole = await membership(ownerB.id, orgB.id);
    expect(sole).toEqual({ role: "member", members: 1 });
    const context = await browser.newContext({ storageState: "tests/.auth/owner-b.json" });
    const page = await context.newPage();
    await page.goto("/dashboard");
    const workspace = page.locator("select").filter({ has: page.locator(`option[value="${orgB.id}"]`) }).first();
    if ((await workspace.inputValue()) !== orgB.id) await workspace.selectOption(orgB.id);
    await expect(workspace).toHaveValue(orgB.id);
    const denied = await page.request.post("/api/agents", {
      data: { connectedAccountId: accountB, systemPrompt: "sole", role: "owner" },
    });
    expect(denied.status()).toBe(403);
    expect(await agentRow(accountB)).toBeUndefined();
    await context.close();

    const owner = await openAgents(browser, "tests/.auth/owner-a.json", orgA.id, ownerA.id, "owner");
    await fillAgent(owner.page, "Shared A", "Live A", "live");
    await owner.page.getByRole("button", { name: "Enable" }).click();
    await expect.poll(async () => (await agentRow(accountA))?.enabled).toBe(true);
    const other = await browser.newContext({ storageState: "tests/.auth/owner-b.json" });
    const otherPage = await other.newPage();
    await db.query(
      `insert into member (id, organization_id, user_id, role, created_at)
       values ('cs01-member-owner-a-b', 'cs01-org-b', 'cs01-user-owner-a', 'member', now())
       on conflict (id) do nothing`,
    );
    await db.query("update member set role = 'owner' where id = 'cs01-member-owner-b'");
    await otherPage.goto("/dashboard");
    const otherWorkspace = otherPage.locator("select").filter({ has: otherPage.locator(`option[value="${orgB.id}"]`) }).first();
    if ((await otherWorkspace.inputValue()) !== orgB.id) await otherWorkspace.selectOption(orgB.id);
    await expect(otherWorkspace).toHaveValue(orgB.id);
    expect((await membership(ownerB.id, orgB.id)).role).toBe("owner");
    const conflict = await otherPage.request.post("/api/agents", {
      data: { connectedAccountId: accountB, systemPrompt: "second", enabled: true },
    });
    expect(conflict.status()).toBe(409);
    expect(await agentRow(accountA)).toMatchObject({ enabled: true });
    expect(await agentRow(accountB)).toBeUndefined();
    await other.close();
    await owner.context.close();
  } finally {
    await db.query(
      `insert into member (id, organization_id, user_id, role, created_at)
       values ('cs01-member-owner-a-b', 'cs01-org-b', 'cs01-user-owner-a', 'member', now())
       on conflict (id) do nothing`,
    );
    await db.query("update member set role = 'owner' where id = 'cs01-member-owner-b'");
    await db.query("delete from reply_agent where connected_account_id = any($1::text[])", [[accountA, accountB]]);
    await db.query("delete from connected_account where id = any($1::text[])", [[accountA, accountB]]);
    await db.end();
  }
});
