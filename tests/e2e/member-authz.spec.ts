import { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { expect, test } from "./harness";

import { ideaA, orgA, orgB, postA } from "../fixtures/cs01-ids";

const require = createRequire(path.resolve("package.json"));
const { Pool } = require("pg");

test("a member cannot approve and cannot see the other workspace", async ({ page }) => {
  await page.goto("/dashboard");
  const workspace = page.getByRole("combobox").first();
  await expect(workspace).toHaveValue(orgA.id);
  await expect(workspace.locator("option", { hasText: orgB.name })).toHaveCount(0);
  const idea = await page.request.get(`/api/ideas/${ideaA}`);
  expect(idea.headers()["content-type"]).toContain("application/json");
  expect(idea.status()).toBe(200);

  const response = await page.request.post(`/api/posts/${postA}/approve`);
  expect(response.headers()["content-type"]).toContain("application/json");
  expect(response.status()).toBe(403);
  const body = await response.json();
  expect(body.error).toContain("admins");
});

test("a member submission is approved into a draft publish job or rejected", async ({ page, browser }) => {
  const marker = `CS01 approval ${randomUUID()}`;
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Create post" }).click();
  await expect(page).toHaveURL(/\/dashboard\/composer/);
  await page.getByRole("textbox", { name: /Caption/ }).fill(marker);
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("Invalid image. Upload again.");
  await page.goto("/dashboard");
  const submitted = await page.request.post("/api/posts", {
    data: { connectedAccountId: "cs01-account-a", body: marker, submitForApproval: true },
  });
  expect(submitted.status()).toBe(200);

  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  const pending = await pool.query("select id, status from post where body = $1", [marker]);
  expect(pending.rows[0].status).toBe("pending_approval");

  const owner = await browser.newContext({ storageState: "tests/.auth/owner-a.json" });
  const ownerPage = await owner.newPage();
  await ownerPage.goto("/dashboard");
  const approved = await ownerPage.request.post(`/api/posts/${pending.rows[0].id}/approve`);
  expect(approved.status()).toBe(200);
  const after = await pool.query("select status from post where id = $1", [pending.rows[0].id]);
  expect(after.rows[0].status).toBe("draft");

  const edit = await ownerPage.request.patch(`/api/posts/${pending.rows[0].id}`, {
    data: { body: `${marker} changed`, connectedAccountId: "cs01-account-a" },
  });
  expect(edit.ok()).toBe(true);
  const still = await pool.query("select body, status from post where id = $1", [pending.rows[0].id]);
  expect(still.rows[0]).toMatchObject({ body: `${marker} changed`, status: "draft" });

  const rejectedMarker = `CS01 reject ${randomUUID()}`;
  const secondSubmit = await page.request.post("/api/posts", {
    data: { connectedAccountId: "cs01-account-a", body: rejectedMarker, submitForApproval: true },
  });
  expect(secondSubmit.status()).toBe(200);
  const second = await pool.query("select id from post where body = $1", [rejectedMarker]);
  const rejected = await ownerPage.request.post(`/api/posts/${second.rows[0].id}/reject`);
  expect(rejected.status()).toBe(200);
  const rejectedRow = await pool.query("select status from post where id = $1", [second.rows[0].id]);
  expect(rejectedRow.rows[0].status).toBe("rejected");
  await owner.close();
  await pool.end();
});
