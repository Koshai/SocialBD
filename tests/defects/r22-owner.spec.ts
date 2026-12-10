import { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { orgA } from "../fixtures/cs01-ids";
import { expect, test } from "../e2e/harness";

const require = createRequire(path.resolve("package.json"));
const { Pool } = require("pg");

test("R22 caption-only save draft persists", async ({ page }) => {
  const marker = `R22 draft ${randomUUID()}`;
  await page.goto("/dashboard");
  await expect(page.getByRole("combobox").first()).toHaveValue(orgA.id);
  await page.getByRole("link", { name: "Create post" }).click();
  await expect(page).toHaveURL(/\/dashboard\/composer$/);
  await expect(page.getByRole("heading", { name: "New post" })).toBeVisible();
  await page.getByRole("textbox", { name: /Caption/ }).fill(marker);
  const [saved] = await Promise.all([
    page.waitForResponse((response) => response.url().includes("/api/posts") && response.request().method() === "POST"),
    page.getByRole("button", { name: "Save draft" }).click(),
  ]);
  expect(saved.status()).toBe(200);
  const savedBody = await saved.json();
  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  const row = await pool.query(
    "select organization_id, connected_account_id, status, media_path, media_mime_type from post where body = $1",
    [marker],
  );
  await pool.end();
  expect(row.rows).toHaveLength(1);
  expect(row.rows[0]).toMatchObject({
    organization_id: orgA.id,
    connected_account_id: "cs01-account-a",
    status: "draft",
    media_path: null,
    media_mime_type: null,
  });
  await page.goto("/dashboard/composer");
  await page.goto(`/dashboard/composer?postId=${savedBody.post.id}`);
  await expect(page.getByRole("textbox", { name: /Caption/ })).toHaveValue(marker);
});

test("R22 caption-only schedule persists", async ({ page }) => {
  const marker = `R22 schedule ${randomUUID()}`;
  await page.goto("/dashboard");
  await expect(page.getByRole("combobox").first()).toHaveValue(orgA.id);
  await page.getByRole("link", { name: "Create post" }).click();
  await expect(page).toHaveURL(/\/dashboard\/composer$/);
  await expect(page.getByRole("heading", { name: "New post" })).toBeVisible();
  await page.getByRole("textbox", { name: /Caption/ }).fill(marker);
  await page.getByLabel("Schedule (optional)").fill("2030-01-15T10:00");
  const [saved] = await Promise.all([
    page.waitForResponse((response) => response.url().includes("/api/posts") && response.request().method() === "POST"),
    page.getByRole("button", { name: "Schedule post" }).click(),
  ]);
  expect(saved.status()).toBe(200);
  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  const row = await pool.query(
    "select status, media_path, media_mime_type, scheduled_at from post where body = $1",
    [marker],
  );
  await pool.end();
  expect(row.rows).toHaveLength(1);
  expect(row.rows[0].status).toBe("scheduled");
  expect(row.rows[0].media_path).toBeNull();
  expect(row.rows[0].media_mime_type).toBeNull();
  expect(new Date(row.rows[0].scheduled_at).toISOString()).toBe("2030-01-15T04:00:00.000Z");
});
