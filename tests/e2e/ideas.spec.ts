import { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { galleryB, ideaA, ideaB, orgA, orgB } from "../fixtures/cs01-ids";
import { expect, test } from "./harness";

const require = createRequire(path.resolve("packages/db/package.json"));
const { Pool } = require("pg");

async function openIdeas(page: import("@playwright/test").Page) {
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Ideas" }).click();
  await expect(page).toHaveURL(/\/dashboard\/ideas/);
}

async function withPool<T>(run: (pool: import("pg").Pool) => Promise<T>) {
  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  try {
    return await run(pool);
  } finally {
    await pool.end();
  }
}

test("creates, reloads, edits, and deletes an idea without touching another field", async ({ page }) => {
  const marker = `CS01 create ${randomUUID()}`;
  await openIdeas(page);
  await page.getByRole("button", { name: "New idea" }).first().click();
  await page.getByLabel("Title").fill(marker);
  await page.getByLabel("Caption / notes").fill("keep this body");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(marker)).toBeVisible();
  await page.reload();
  await expect(page.getByText(marker)).toBeVisible();

  const card = page.locator("li").filter({ hasText: marker });
  await card.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Title").fill(`${marker} edited`);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(`${marker} edited`)).toBeVisible();
  const row = await withPool((pool) =>
    pool.query("select title, body from content_idea where title = $1", [`${marker} edited`]),
  );
  expect(row.rows[0].body).toBe("keep this body");

  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("li").filter({ hasText: `${marker} edited` }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText(`${marker} edited`)).toHaveCount(0);
});

test("an empty title is stored as Untitled idea and cancel leaves the row unchanged", async ({ page }) => {
  await openIdeas(page);
  await page.getByRole("button", { name: "New idea" }).first().click();
  await page.getByLabel("Caption / notes").fill("body only");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Untitled idea")).toBeVisible();

  const card = page.locator("li").filter({ hasText: "body only" });
  await card.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Title").fill("should not persist");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("should not persist")).toHaveCount(0);
  const row = await withPool((pool) =>
    pool.query("select title from content_idea where body = 'body only' and organization_id = $1", [orgA.id]),
  );
  expect(row.rows.some((item: { title: string }) => item.title === "Untitled idea")).toBe(true);
});

test("the archived filter shows the empty state while fixture ideas stay in brainstorm", async ({ page }) => {
  await openIdeas(page);
  await expect(page.getByText("CS01 idea A")).toBeVisible();
  await page.getByRole("tab", { name: /Archived/ }).click();
  await expect(page.getByText("No ideas yet")).toBeVisible();
});

test("AI generate, expand, brainstorm, and provider failures stay inside the editor", async ({ page }) => {
  await openIdeas(page);
  await page.getByRole("button", { name: "New idea" }).first().click();
  const form = page.locator("form");
  await form.getByLabel("AI tone").selectOption("professional");
  await form.getByLabel("AI topic").fill("CS01-MODE:valid clothing brief");
  await form.getByRole("button", { name: "Generate idea" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("CS01 generated title");

  await form.getByLabel("AI topic").fill("CS01-MODE:expand");
  page.once("dialog", (dialog) => dialog.accept());
  await form.getByRole("button", { name: "Expand caption" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("CS01 expanded title");

  await form.getByLabel("AI topic").fill("CS01-MODE:malformed");
  await form.getByRole("button", { name: "Generate idea" }).click();
  await expect(page.locator("p[role=alert]")).toContainText(/invalid JSON/i);

  await form.getByLabel("AI topic").fill("CS01-MODE:empty");
  await form.getByRole("button", { name: "Generate idea" }).click();
  await expect(page.locator("p[role=alert]")).toContainText(/empty/i);

  await form.getByLabel("AI topic").fill("CS01-MODE:error");
  await form.getByRole("button", { name: "Generate idea" }).click();
  await expect(page.locator("p[role=alert]")).toContainText(/synthetic provider error/);

  await form.getByLabel("AI topic").fill("CS01-MODE:brainstorm");
  await page.getByRole("button", { name: "Suggest 3 ideas" }).click();
  await expect(page.getByText("CS01 brainstorm one")).toBeVisible();
  await expect(page.getByText("CS01 brainstorm two")).toBeVisible();
});

test("starter and workspace images, tags, and a campaign persist on the idea", async ({ page }) => {
  const marker = `CS01 gallery ${randomUUID()}`;
  await openIdeas(page);
  await page.getByRole("button", { name: "New idea" }).first().click();
  await page.getByLabel("Title").fill(marker);
  await page.getByLabel("Caption / notes").fill("gallery body");
  await page.getByRole("button", { name: "Eid Mubarak" }).click();
  await page.getByRole("textbox", { name: "Tags" }).fill("eid, sale");
  await page.getByLabel("New campaign").fill("CS01 Eid campaign");
  await page.getByRole("button", { name: "Add campaign" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(marker)).toBeVisible();

  const starter = await withPool((pool) =>
    pool.query(
      `select i.gallery_image_id, i.campaign_id, c.name as campaign
       from content_idea i
       left join campaign c on c.id = i.campaign_id
       where i.title = $1`,
      [marker],
    ),
  );
  expect(starter.rows[0].gallery_image_id).toBe("eid-gold");
  expect(starter.rows[0].campaign).toBe("CS01 Eid campaign");

  const created = await page.request.post("/api/ideas", {
    data: {
      title: `${marker} workspace`,
      body: "workspace body",
      workspaceGalleryId: "cs01-gallery-a",
      tagNames: ["dhaka"],
    },
  });
  expect(created.status()).toBe(200);
  expect(created.headers()["content-type"] ?? "").toContain("application/json");
  const linked = await withPool((pool) =>
    pool.query("select workspace_gallery_id from content_idea where title = $1", [`${marker} workspace`]),
  );
  expect(linked.rows[0].workspace_gallery_id).toBe("cs01-gallery-a");

  const storedId = await withPool((pool) =>
    pool.query("select id from content_idea where title = $1", [marker]),
  );
  const clearedResponse = await page.request.patch(`/api/ideas/${storedId.rows[0].id}`, {
    data: { galleryImageId: null, workspaceGalleryId: null },
  });
  expect(clearedResponse.status()).toBe(200);
  expect(clearedResponse.headers()["content-type"] ?? "").toContain("application/json");
  const cleared = await withPool((pool) =>
    pool.query("select gallery_image_id, workspace_gallery_id from content_idea where id = $1", [storedId.rows[0].id]),
  );
  expect(cleared.rows[0].gallery_image_id).toBeNull();
  expect(cleared.rows[0].workspace_gallery_id).toBeNull();
});

test("turning an idea into a post opens the composer and does not publish", async ({ page }) => {
  const before = await withPool((pool) =>
    pool.query("select count(*)::int as count from post where organization_id = $1 and status = 'published'", [orgA.id]),
  );
  await openIdeas(page);
  const card = page.locator("li").filter({ hasText: "CS01 idea A" });
  await card.getByRole("link", { name: "Turn into post" }).click();
  await expect(page).toHaveURL(new RegExp(`ideaId=${ideaA}`));
  await expect(page.getByText("Creating a post from idea: CS01 idea A")).toBeVisible();
  const after = await withPool((pool) =>
    pool.query("select count(*)::int as count from post where organization_id = $1 and status = 'published'", [orgA.id]),
  );
  expect(after.rows[0].count).toBe(before.rows[0].count);
  const idea = await withPool((pool) =>
    pool.query("select title, body from content_idea where id = $1", [ideaA]),
  );
  expect(idea.rows[0].title).toBe("CS01 idea A");
});

test("cross-tenant idea reads, writes, and gallery links are JSON denials", async ({ page, browser }) => {
  const foreignPatch = await page.request.patch(`/api/ideas/${ideaB}`, { data: { title: "stolen" } });
  expect(foreignPatch.status()).toBe(404);
  expect(foreignPatch.headers()["content-type"] ?? "").toContain("application/json");

  const foreignDelete = await page.request.delete(`/api/ideas/${ideaB}`);
  expect(foreignDelete.status()).toBe(404);
  expect(foreignDelete.headers()["content-type"] ?? "").toContain("application/json");

  const foreignGallery = await page.request.post("/api/ideas", {
    data: { title: "cross gallery", body: "no", workspaceGalleryId: galleryB },
  });
  expect(foreignGallery.status()).toBe(400);
  expect(foreignGallery.headers()["content-type"] ?? "").toContain("application/json");

  const forged = await page.request.post("/api/ideas", {
    data: { title: "forged idea", body: "stay in A", organizationId: orgB.id },
  });
  expect(forged.status()).toBe(200);
  const forgedBody = await forged.json();
  const stored = await withPool((pool) =>
    pool.query("select organization_id from content_idea where id = $1", [forgedBody.idea.id]),
  );
  expect(stored.rows[0].organization_id).toBe(orgA.id);

  const other = await browser.newContext({ storageState: "tests/.auth/owner-b.json" });
  const otherPage = await other.newPage();
  await otherPage.goto("/dashboard");
  await expect(otherPage.getByRole("combobox").first()).toHaveValue(orgB.id);
  const denied = await otherPage.request.get(`/api/ideas/${ideaA}`, { maxRedirects: 0 });
  expect(denied.status()).toBe(404);
  expect(denied.headers()["content-type"] ?? "").toContain("application/json");
  await other.close();
});

test("records the populated Ideas accessibility nodes", async ({ page }, testInfo) => {
  await openIdeas(page);
  await expect(page.getByText("CS01 idea A")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("ideas-desktop.png"), fullPage: true });
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  await testInfo.attach("ideas-a11y-en-light", {
    body: JSON.stringify(
      serious.flatMap((violation) =>
        violation.nodes.map((node) => ({
          id: violation.id,
          impact: violation.impact,
          target: node.target.join(" "),
        })),
      ),
    ),
    contentType: "application/json",
  });
});
