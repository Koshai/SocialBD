import path from "node:path";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { expect, test } from "./harness";

const require = createRequire(path.resolve("packages/db/package.json"));
const { Pool } = require("pg");

test("mobile Bangla dark Ideas page is characterized", async ({ page, context }, testInfo) => {
  await context.addCookies([
    { name: "socialbd-locale", value: "bn", url: "http://127.0.0.1:3011" },
    { name: "socialbd-theme", value: "dark", url: "http://127.0.0.1:3011" },
  ]);
  await page.goto("/dashboard/ideas");
  await expect(page.locator("html")).toHaveAttribute("lang", "bn");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("main")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("ideas-mobile-bn-dark.png"), fullPage: true });
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  await testInfo.attach("ideas-a11y-bn-dark-mobile", {
    body: JSON.stringify(serious.map((item) => ({ id: item.id, impact: item.impact, nodes: item.nodes.length }))),
    contentType: "application/json",
  });
});

test("mobile Bangla dark can remove a starter image", async ({ page, context }) => {
  await context.addCookies([
    { name: "socialbd-locale", value: "bn", url: "http://127.0.0.1:3011" },
    { name: "socialbd-theme", value: "dark", url: "http://127.0.0.1:3011" },
  ]);
  const title = `FIX02 mobile ${randomUUID()}`;
  await page.goto("/dashboard/ideas");
  await expect(page.locator("html")).toHaveAttribute("lang", "bn");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "নতুন আইডিয়া" }).first().click();
  await page.getByLabel("শিরোনাম").fill(title);
  await page.getByRole("button", { name: "ঈদ মোবারক" }).click();
  await page.locator("form").getByRole("button", { name: "সংরক্ষণ" }).click();
  await expect(page.getByText(title)).toBeVisible();
  await page.locator("li").filter({ hasText: title }).getByRole("button", { name: "সম্পাদনা" }).click();
  await page.getByRole("button", { name: "ছবি সরান" }).click();
  const [saved] = await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes("/api/ideas/") && response.request().method() === "PATCH",
    ),
    page.locator("form").getByRole("button", { name: "সংরক্ষণ" }).click(),
  ]);
  expect(saved.ok()).toBe(true);
  const body = await saved.json();
  expect(body.idea.galleryImageId).toBeNull();
  await expect(page.getByText(title)).toBeVisible();

  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  try {
    const stored = await pool.query(
      "select gallery_image_id, workspace_gallery_id from content_idea where title = $1",
      [title],
    );
    expect(stored.rows[0]).toEqual({ gallery_image_id: null, workspace_gallery_id: null });
  } finally {
    await pool.end();
  }
});
