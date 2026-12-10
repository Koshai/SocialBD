import path from "node:path";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { expect, test, type Page } from "./harness";

const require = createRequire(path.resolve("packages/db/package.json"));
const { Pool } = require("pg");

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function withPool<T>(run: (pool: import("pg").Pool) => Promise<T>) {
  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  try {
    return await run(pool);
  } finally {
    await pool.end();
  }
}

async function openIdeas(page: Page) {
  await expect(async () => {
    await page.goto("/dashboard/ideas");
    await expect(page.getByRole("button", { name: "New idea" })).toBeVisible({ timeout: 2000 });
  }).toPass();
}

async function ideaRow(title: string) {
  return withPool((pool) =>
    pool.query(
      `select i.id, i.title, i.body, i.status, i.campaign_id, i.gallery_image_id, i.workspace_gallery_id,
              g.media_path, g.media_mime_type
       from content_idea i
       left join workspace_gallery_image g on g.id = i.workspace_gallery_id
       where i.title = $1`,
      [title],
    ),
  );
}

async function saveEditor(page: Page) {
  const [saved] = await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes("/api/ideas") && response.request().method() !== "GET",
    ),
    page.locator("form").getByRole("button", { name: "Save" }).click(),
  ]);
  expect(saved.ok()).toBe(true);
  return saved.json();
}

async function uploadWorkspaceImage(page: Page, label: string) {
  await page.getByRole("tab", { name: "My images" }).click();
  await page.getByLabel("Label (optional)").fill(label);
  await page.locator("input[type=file]").setInputFiles({
    name: `${label}.png`,
    mimeType: "image/png",
    buffer: png,
  });
  const [uploaded] = await Promise.all([
    page.waitForResponse((response) => response.url().includes("/api/gallery") && response.request().method() === "POST"),
    page.getByRole("button", { name: "Upload to gallery" }).click(),
  ]);
  expect(uploaded.ok()).toBe(true);
  const body = await uploaded.json();
  const tile = page.getByRole("button", { name: label }).filter({ has: page.locator("img") });
  await expect(tile).toBeVisible();
  await tile.click();
  await expect(page.getByRole("button", { name: "Remove image" })).toBeVisible();
  return body.image.id as string;
}

test("removes a starter image from the editor and keeps it cleared after reload", async ({ page }) => {
  const title = `FIX02 starter ${randomUUID()}`;
  await openIdeas(page);
  await page.getByRole("button", { name: "New idea" }).first().click();
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Caption / notes").fill("starter body");
  await page.getByRole("button", { name: "Eid Mubarak" }).click();
  await page.getByRole("textbox", { name: "Tags" }).fill("eid, sale");
  const campaign = `FIX02 campaign ${randomUUID()}`;
  await page.getByLabel("New campaign").fill(campaign);
  await page.getByRole("button", { name: "Add campaign" }).click();
  const created = await saveEditor(page);
  expect(created.idea.galleryImageId).toBe("eid-gold");

  await page.reload();
  await page.locator("li").filter({ hasText: title }).getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Remove image" }).click();
  await expect(page.getByRole("button", { name: "Remove image" })).toHaveCount(0);
  const saved = await saveEditor(page);
  expect(saved.idea.galleryImageId).toBeNull();
  expect(saved.idea.workspaceGalleryId).toBeNull();

  const stored = await ideaRow(title);
  expect(stored.rows[0]).toMatchObject({
    title,
    body: "starter body",
    status: "brainstorm",
    gallery_image_id: null,
    workspace_gallery_id: null,
  });
  const campaignRow = await withPool((pool) =>
    pool.query("select name from campaign where id = $1", [stored.rows[0].campaign_id]),
  );
  expect(campaignRow.rows[0].name).toBe(campaign);
  const tags = await withPool((pool) =>
    pool.query(
      `select t.name from content_idea_tag it join content_tag t on t.id = it.tag_id where it.idea_id = $1 order by t.name`,
      [stored.rows[0].id],
    ),
  );
  expect(tags.rows.map((row: { name: string }) => row.name)).toEqual(["eid", "sale"]);

  await page.reload();
  await page.locator("li").filter({ hasText: title }).getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("button", { name: "Remove image" })).toHaveCount(0);
});

test("removes a workspace image that is outside the current category and search", async ({ page }) => {
  const title = `FIX02 workspace ${randomUUID()}`;
  const label = `FIX02 label ${randomUUID()}`;
  await openIdeas(page);
  await page.getByRole("button", { name: "New idea" }).first().click();
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Caption / notes").fill("workspace body");
  const imageId = await uploadWorkspaceImage(page, label);
  const created = await saveEditor(page);
  expect(created.idea.workspaceGalleryId).toBe(imageId);
  expect(created.idea.galleryImageId).toBeNull();

  await page.reload();
  await page.locator("li").filter({ hasText: title }).getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("button", { name: "Remove image" })).toBeVisible();
  await page.getByRole("tab", { name: "My images" }).click();
  await page.getByLabel("Category").selectOption({ label: "Offers & launches" });
  await page.getByLabel("Search by label").fill("zzzz-no-match");
  await expect(page.getByText("No images match that label in this category.")).toBeVisible();
  await expect(page.getByRole("button", { name: label })).toHaveCount(0);
  await page.getByRole("button", { name: "Remove image" }).click();
  const saved = await saveEditor(page);
  expect(saved.idea.galleryImageId).toBeNull();
  expect(saved.idea.workspaceGalleryId).toBeNull();

  const stored = await ideaRow(title);
  expect(stored.rows[0].gallery_image_id).toBeNull();
  expect(stored.rows[0].workspace_gallery_id).toBeNull();
  const asset = await withPool((pool) =>
    pool.query("select id, media_path from workspace_gallery_image where id = $1", [imageId]),
  );
  expect(asset.rows).toHaveLength(1);
  const media = await page.request.get(`/api/media/${encodeURIComponent(asset.rows[0].media_path)}`);
  expect(media.status()).toBe(200);
  expect((await media.body()).byteLength).toBeGreaterThan(0);

  await page.reload();
  await page.locator("li").filter({ hasText: title }).getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("button", { name: "Remove image" })).toHaveCount(0);
});

test("cancel keeps the saved image and a failed save does not report removal", async ({ page }) => {
  const title = `FIX02 cancel ${randomUUID()}`;
  await openIdeas(page);
  await page.getByRole("button", { name: "New idea" }).first().click();
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Caption / notes").fill("cancel body");
  await page.getByRole("button", { name: "Eid Mubarak" }).click();
  await saveEditor(page);

  await page.locator("li").filter({ hasText: title }).getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Remove image" }).click();
  await page.locator("form").getByRole("button", { name: "Cancel" }).click();
  await page.locator("li").filter({ hasText: title }).getByRole("button", { name: "Edit" }).click();
  await expect(page.getByText("Selected: Eid Mubarak")).toBeVisible();
  const kept = await ideaRow(title);
  expect(kept.rows[0].gallery_image_id).toBe("eid-gold");

  await page.route("**/api/ideas/**", async (route) => {
    if (route.request().method() === "PATCH") {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Could not save idea." }),
      });
      return;
    }
    await route.continue();
  });
  await page.getByRole("button", { name: "Remove image" }).click();
  await page.locator("form").getByRole("button", { name: "Save" }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText("Could not save idea.");
  const unchanged = await ideaRow(title);
  expect(unchanged.rows[0]).toMatchObject({
    body: "cancel body",
    status: "brainstorm",
    gallery_image_id: "eid-gold",
    workspace_gallery_id: null,
  });
});

test("starter and workspace images replace each other and do not leak across ideas", async ({ page }) => {
  const starterTitle = `FIX02 swap starter ${randomUUID()}`;
  const workspaceTitle = `FIX02 swap workspace ${randomUUID()}`;
  const label = `FIX02 swap ${randomUUID()}`;
  await openIdeas(page);
  await page.getByRole("button", { name: "New idea" }).first().click();
  await page.getByLabel("Title").fill(starterTitle);
  await page.getByLabel("Caption / notes").fill("swap body");
  await page.getByRole("button", { name: "Eid Mubarak" }).click();
  await saveEditor(page);

  await page.locator("li").filter({ hasText: starterTitle }).getByRole("button", { name: "Edit" }).click();
  await uploadWorkspaceImage(page, label);
  const swapped = await saveEditor(page);
  expect(swapped.idea.galleryImageId).toBeNull();
  expect(swapped.idea.workspaceGalleryId).toBeTruthy();

  await page.locator("li").filter({ hasText: starterTitle }).getByRole("button", { name: "Edit" }).click();
  await page.getByRole("tab", { name: "Starter library" }).click();
  await page.getByRole("button", { name: "Eid Mubarak" }).click();
  const restored = await saveEditor(page);
  expect(restored.idea.galleryImageId).toBe("eid-gold");
  expect(restored.idea.workspaceGalleryId).toBeNull();

  await page.getByRole("button", { name: "New idea" }).first().click();
  await page.getByLabel("Title").fill(workspaceTitle);
  await page.getByLabel("Caption / notes").fill("second body");
  await page.getByRole("tab", { name: "My images" }).click();
  await page.getByRole("button", { name: label }).click();
  await saveEditor(page);

  await page.locator("li").filter({ hasText: starterTitle }).getByRole("button", { name: "Edit" }).click();
  await expect(page.getByText("Selected: Eid Mubarak")).toBeVisible();
  await page.locator("li").filter({ hasText: workspaceTitle }).getByRole("button", { name: "Edit" }).click();
  await expect(page.getByText(`Selected: ${label}`)).toBeVisible();
  await expect(page.getByText("Selected: Eid Mubarak")).toHaveCount(0);
});

test("promoting a removed image does not attach it, and caption-only save still works", async ({ page }) => {
  const title = `FIX02 promote ${randomUUID()}`;
  const label = `FIX02 promote ${randomUUID()}`;
  await openIdeas(page);
  await page.getByRole("button", { name: "New idea" }).first().click();
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Caption / notes").fill("promote body");
  await uploadWorkspaceImage(page, label);
  await saveEditor(page);

  await page.locator("li").filter({ hasText: title }).getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Remove image" }).click();
  await saveEditor(page);

  await page.locator("li").filter({ hasText: title }).getByRole("link", { name: "Turn into post" }).click();
  await expect(page.getByText(`Creating a post from idea: ${title}`)).toBeVisible();
  await expect(page.getByRole("img", { name: "Upload preview" })).toHaveCount(0);
  const caption = `FIX02 caption ${randomUUID()}`;
  await page.getByRole("textbox", { name: /Caption/ }).fill(caption);
  const [posted] = await Promise.all([
    page.waitForResponse((response) => response.url().endsWith("/api/posts") && response.request().method() === "POST"),
    page.getByRole("button", { name: "Save draft" }).click(),
  ]);
  expect(posted.ok()).toBe(true);
  const post = await withPool((pool) =>
    pool.query("select media_path, media_mime_type, body from post where body = $1", [caption]),
  );
  expect(post.rows[0]).toMatchObject({ media_path: null, media_mime_type: null, body: caption });
});

test("removes a workspace image when the metadata lookup fails", async ({ page }) => {
  const title = `FIX02 unresolved ${randomUUID()}`;
  const label = `FIX02 unresolved ${randomUUID()}`;
  await openIdeas(page);
  await page.getByRole("button", { name: "New idea" }).first().click();
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Caption / notes").fill("unresolved body");
  const imageId = await uploadWorkspaceImage(page, label);
  await saveEditor(page);

  await page.route("**/api/gallery?category=all**", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: "Could not load your gallery." }),
    }),
  );
  await page.reload();
  await page.locator("li").filter({ hasText: title }).getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("button", { name: "Remove image" })).toBeVisible();
  await expect(page.getByText("Selected: Could not load your gallery.")).toBeVisible();
  await page.getByRole("button", { name: "Remove image" }).click();
  const saved = await saveEditor(page);
  expect(saved.idea.galleryImageId).toBeNull();
  expect(saved.idea.workspaceGalleryId).toBeNull();

  const stored = await ideaRow(title);
  expect(stored.rows[0].gallery_image_id).toBeNull();
  expect(stored.rows[0].workspace_gallery_id).toBeNull();
  const asset = await withPool((pool) =>
    pool.query("select id, media_path from workspace_gallery_image where id = $1", [imageId]),
  );
  expect(asset.rows).toHaveLength(1);
  const media = await page.request.get(`/api/media/${encodeURIComponent(asset.rows[0].media_path)}`);
  expect(media.status()).toBe(200);
  expect((await media.body()).byteLength).toBeGreaterThan(0);

  await page.reload();
  await page.locator("li").filter({ hasText: title }).getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("button", { name: "Remove image" })).toHaveCount(0);
});

test("a late gallery response does not restore a removed image", async ({ page }) => {
  const title = `FIX02 delayed ${randomUUID()}`;
  const label = `FIX02 delayed ${randomUUID()}`;
  await openIdeas(page);
  await page.getByRole("button", { name: "New idea" }).first().click();
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Caption / notes").fill("delayed body");
  await uploadWorkspaceImage(page, label);
  await saveEditor(page);

  let release: () => void = () => {};
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  let markStarted: () => void = () => {};
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  await page.route("**/api/gallery?category=all**", async (route) => {
    markStarted();
    await hold;
    await route.continue();
  });
  await page.reload();
  await page.locator("li").filter({ hasText: title }).getByRole("button", { name: "Edit" }).click();
  await started;
  await page.getByRole("button", { name: "Remove image" }).click();
  await expect(page.getByRole("button", { name: "Remove image" })).toHaveCount(0);

  const released = page.waitForResponse((response) => response.url().includes("/api/gallery?category=all"));
  release();
  await released;
  await expect(page.getByText(`Selected: ${label}`)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove image" })).toHaveCount(0);
  const saved = await saveEditor(page);
  expect(saved.idea.workspaceGalleryId).toBeNull();
  expect(saved.idea.galleryImageId).toBeNull();
});
