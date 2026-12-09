import { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { orgA } from "../fixtures/cs01-ids";
import { expect, test } from "../e2e/harness";

const require = createRequire(path.resolve("package.json"));
const { Pool } = require("pg");

test("R23 approval survives as a distinct state after a material edit", async ({ page, browser }) => {
  const marker = `R23 ${randomUUID()}`;
  await page.goto("/dashboard");
  const created = await page.request.post("/api/posts", {
    data: { connectedAccountId: "cs01-account-a", body: marker, submitForApproval: true },
  });
  expect(created.status()).toBe(200);
  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  const pending = await pool.query("select id from post where body = $1", [marker]);
  const member = await browser.newContext({ storageState: "tests/.auth/member-a.json" });
  const memberPage = await member.newPage();
  await memberPage.goto("/dashboard");
  await expect(memberPage.getByRole("combobox").first()).toHaveValue(orgA.id);
  const denied = await memberPage.request.post(`/api/posts/${pending.rows[0].id}/approve`);
  expect(denied.status()).toBe(403);
  await member.close();
  const approved = await page.request.post(`/api/posts/${pending.rows[0].id}/approve`);
  expect(approved.status()).toBe(200);
  const edit = await page.request.patch(`/api/posts/${pending.rows[0].id}`, {
    data: { body: `${marker} changed`, connectedAccountId: "cs01-account-a" },
  });
  const row = await pool.query("select status, body from post where id = $1", [pending.rows[0].id]);
  await pool.end();
  expect(edit.ok()).toBe(false);
  expect(row.rows[0].status).not.toBe("draft");
  expect(row.rows[0].body).toBe(marker);
});
