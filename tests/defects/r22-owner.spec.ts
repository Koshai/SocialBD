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
  await page.getByRole("button", { name: "Save draft" }).click();
  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  const row = await pool.query("select id from post where body = $1", [marker]);
  await pool.end();
  expect(row.rows).toHaveLength(1);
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
  await page.getByRole("button", { name: "Schedule post" }).click();
  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  const row = await pool.query("select status from post where body = $1", [marker]);
  await pool.end();
  expect(row.rows[0]?.status).toBe("scheduled");
});
