import { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { galleryA, orgA, orgB, postB } from "../fixtures/cs01-ids";
import { expect, test } from "./harness";

const require = createRequire(path.resolve("package.json"));
const { Pool } = require("pg");
const { Redis } = require("ioredis");

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

function caption(page: Page) {
  return page.getByRole("textbox", { name: /Caption/ });
}

async function openComposer(page: Page) {
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Create post" }).click();
  await expect(page).toHaveURL(/\/dashboard\/composer/);
  await expect(page.getByRole("heading", { name: "New post" })).toBeVisible();
}

async function withPool<T>(run: (pool: import("pg").Pool) => Promise<T>) {
  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  try {
    return await run(pool);
  } finally {
    await pool.end();
  }
}

async function publishJob(postId: string) {
  const redis = new Redis(acceptanceEnv().REDIS_URL, { maxRetriesPerRequest: 1 });
  try {
    const keys = await redis.keys(`*${postId}*`);
    return keys;
  } finally {
    redis.disconnect();
  }
}

test("opening Create Post lists the workspace channel and rejects an empty draft", async ({ page }, testInfo) => {
  await openComposer(page);
  await expect(page.getByLabel("Channel")).toContainText("Fixture cs01-org-a");
  await expect(page.getByLabel("Channel").locator("option")).toHaveCount(1);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("Add a caption or an image.");
  await page.screenshot({ path: testInfo.outputPath("composer-empty.png"), fullPage: true });
});

test("template replacement can be cancelled and keeps the schedule field", async ({ page }, testInfo) => {
  await openComposer(page);
  await caption(page).fill("keep this caption");
  await page.getByLabel("Schedule (optional)").fill("2030-06-01T09:30");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Eid Mubarak" }).click();
  await expect(caption(page)).toHaveValue("keep this caption");
  await expect(page.getByLabel("Schedule (optional)")).toHaveValue("2030-06-01T09:30");

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Eid Mubarak" }).click();
  await expect(caption(page)).toHaveValue(/Eid Mubarak from/);
  await expect(page.getByLabel("Schedule (optional)")).toHaveValue("2030-06-01T09:30");
  await page.screenshot({ path: testInfo.outputPath("composer-template.png"), fullPage: true });
});

test("the browser caption workflow uses the synthetic provider", async ({ page }, testInfo) => {
  await openComposer(page);
  await caption(page).fill("CS01-MODE:caption");
  await page.getByLabel("AI tone").selectOption("professional");
  await page.getByLabel("Caption language").selectOption("bn");
  await page.getByRole("button", { name: "Generate caption" }).click();
  await expect(caption(page)).toHaveValue("CS01 caption fixture");
  await page.screenshot({ path: testInfo.outputPath("composer-caption.png"), fullPage: true });

  await caption(page).fill("CS01-MODE:empty");
  await page.getByRole("button", { name: "Generate caption" }).click();
  await expect(page.locator("p[role=alert]")).toBeVisible();

  await caption(page).fill("CS01-MODE:broken");
  await page.getByRole("button", { name: "Generate caption" }).click();
  await expect(page.locator("p[role=alert]")).toBeVisible();

  await caption(page).fill("CS01-MODE:error");
  await page.getByRole("button", { name: "Generate caption" }).click();
  await expect(page.locator("p[role=alert]")).toContainText(/synthetic provider error|Could not generate/i);

  await caption(page).fill("no fixture marker");
  await page.getByRole("button", { name: "Generate caption" }).click();
  await expect(page.locator("p[role=alert]")).toBeVisible();
  await expect(caption(page)).toHaveValue("no fixture marker");
});

test("uploads, previews, replaces, removes, and reloads an image on a draft", async ({ page }, testInfo) => {
  const marker = `CS01 media ${randomUUID()}`;
  await openComposer(page);
  await caption(page).fill(marker);
  await page.locator("input[type=file]").setInputFiles({ name: "one.png", mimeType: "image/png", buffer: png });
  const preview = page.getByRole("img", { name: "Upload preview" });
  await expect(preview).toBeVisible();
  const firstSrc = await preview.getAttribute("src");
  expect(firstSrc).toContain("/api/media/");

  await page.locator("input[type=file]").setInputFiles({ name: "two.png", mimeType: "image/png", buffer: png });
  await expect(preview).not.toHaveAttribute("src", firstSrc ?? "");
  await page.screenshot({ path: testInfo.outputPath("composer-image.png"), fullPage: true });
  const [savedDraft] = await Promise.all([
    page.waitForResponse((response) => response.url().endsWith("/api/posts") && response.request().method() === "POST"),
    page.getByRole("button", { name: "Save draft" }).click(),
  ]);
  expect(savedDraft.status()).toBe(200);

  const saved = await withPool((pool) =>
    pool.query(
      "select id, organization_id, media_path, status from post where body = $1 and organization_id = $2",
      [marker, orgA.id],
    ),
  );
  expect(saved.rows[0].status).toBe("draft");
  expect(saved.rows[0].organization_id).toBe(orgA.id);
  expect(String(saved.rows[0].media_path)).toContain(`${orgA.id}/`);
  const media = await page.request.get(`/api/media/${encodeURIComponent(saved.rows[0].media_path)}`);
  expect(media.status()).toBe(200);
  expect(media.headers()["content-type"]).toContain("image/png");

  await page.goto(`/dashboard/composer?postId=${saved.rows[0].id}`);
  await expect(caption(page)).toHaveValue(marker);
  await expect(page.getByRole("img", { name: "Upload preview" })).toBeVisible();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("img", { name: "Upload preview" })).toHaveCount(0);
  const [clearedSave] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === "PATCH"),
    page.getByRole("button", { name: "Save changes" }).click(),
  ]);
  expect(clearedSave.status()).toBe(200);
  const cleared = await withPool((pool) =>
    pool.query("select media_path from post where id = $1", [saved.rows[0].id]),
  );
  expect(cleared.rows[0].media_path).toBeNull();
});

test("rejects an unsupported upload and an oversized image", async ({ page }) => {
  await openComposer(page);
  await page.locator("input[type=file]").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not an image"),
  });
  await expect(page.locator("p[role=alert]")).toContainText("Only image files");
  const rejected = await page.request.post("/api/media/upload", {
    multipart: {
      file: { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not an image") },
    },
  });
  expect(rejected.status()).toBe(400);
  expect((await rejected.json()).error).toContain("Only JPEG, PNG, GIF, and WebP");

  const oversized = await page.request.post("/api/media/upload", {
    multipart: {
      file: {
        name: "big.png",
        mimeType: "image/png",
        buffer: Buffer.alloc(8 * 1024 * 1024 + 1),
      },
    },
  });
  expect(oversized.status()).toBe(400);
  expect(oversized.headers()["content-type"]).toContain("application/json");
  expect((await oversized.json()).error).toContain("8 MB");
});

test("a caption-only draft is rejected because null media is coerced to text", async ({ page }) => {
  const marker = `CS01 draft ${randomUUID()}`;
  await openComposer(page);
  await caption(page).fill(marker);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("Invalid image. Upload again.");
  const row = await withPool((pool) =>
    pool.query("select count(*) from post where body = $1", [marker]),
  );
  expect(Number(row.rows[0].count)).toBe(0);

  await page.goto("/dashboard");
  const created = await page.request.post("/api/posts", {
    data: { connectedAccountId: "cs01-account-a", body: marker },
  });
  expect(created.status()).toBe(200);
  const saved = await created.json();
  expect(saved.post.status).toBe("draft");
  expect(saved.post.organizationId).toBe(orgA.id);
  expect(await publishJob(saved.post.id)).toEqual([]);

  await page.goto(`/dashboard/composer?postId=${saved.post.id}`);
  await expect(caption(page)).toHaveValue(marker);
  await caption(page).fill(`${marker} edited`);
  await page.goto("/dashboard");
  await page.goto(`/dashboard/composer?postId=${saved.post.id}`);
  await expect(caption(page)).toHaveValue(marker);
  await caption(page).fill(`${marker} edited`);
  const [update] = await Promise.all([
    page.waitForResponse((response) => response.url().includes(`/api/posts/${saved.post.id}`)),
    page.getByRole("button", { name: "Save changes" }).click(),
  ]);
  expect(update.status()).toBe(200);
  const edited = await withPool((pool) =>
    pool.query("select body, status from post where id = $1", [saved.post.id]),
  );
  expect(edited.rows[0]).toMatchObject({ body: `${marker} edited`, status: "draft" });
});

test("scheduling stores a future Dhaka timestamp and a delayed job", async ({ page }, testInfo) => {
  const marker = `CS01 schedule ${randomUUID()}`;
  await openComposer(page);
  await caption(page).fill(marker);
  await page.getByLabel("Schedule (optional)").fill("2030-01-15T10:00");
  await page.screenshot({ path: testInfo.outputPath("composer-schedule.png"), fullPage: true });
  await page.getByRole("button", { name: "Schedule post" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("Invalid image. Upload again.");

  await page.goto("/dashboard");
  const created = await page.request.post("/api/posts", {
    data: {
      connectedAccountId: "cs01-account-a",
      body: marker,
      scheduledAt: "2030-01-15T04:00:00.000Z",
    },
  });
  expect(created.status()).toBe(200);
  const row = await withPool((pool) =>
    pool.query("select id, status, scheduled_at from post where body = $1", [marker]),
  );
  expect(row.rows[0].status).toBe("scheduled");
  expect(new Date(row.rows[0].scheduled_at).toISOString()).toBe("2030-01-15T04:00:00.000Z");
  expect(await publishJob(row.rows[0].id)).not.toEqual([]);

  const moved = await page.request.patch(`/api/posts/${row.rows[0].id}`, {
    data: { scheduledAt: "2030-01-16T04:00:00.000Z" },
  });
  expect(moved.status()).toBe(200);
  const stored = await withPool((pool) =>
    pool.query("select status, scheduled_at from post where id = $1", [row.rows[0].id]),
  );
  expect(stored.rows[0].status).toBe("scheduled");
  expect(new Date(stored.rows[0].scheduled_at).toISOString()).toBe("2030-01-16T04:00:00.000Z");
});

test("an idea handoff keeps the idea and attaches its gallery file", async ({ page }, testInfo) => {
  const marker = `CS01 handoff ${randomUUID()}`;
  await page.goto("/dashboard");
  await expect(page.getByRole("combobox").first()).toBeVisible();
  const created = await page.request.post("/api/ideas", {
    data: { title: marker, body: "handoff body", workspaceGalleryId: galleryA },
  });
  expect(created.status()).toBe(200);
  expect(created.headers()["content-type"]).toContain("application/json");
  const ideaId = (await created.json()).idea.id as string;
  await page.goto(`/dashboard/composer?ideaId=${ideaId}`);
  await expect(page.getByText(`Creating a post from idea: ${marker}`)).toBeVisible();
  await expect(caption(page)).toHaveValue("handoff body");
  await expect(page.getByRole("img", { name: "Upload preview" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("composer-handoff.png"), fullPage: true });
  const [savedPost] = await Promise.all([
    page.waitForResponse((response) => response.url().endsWith("/api/posts") && response.request().method() === "POST"),
    page.getByRole("button", { name: "Save draft" }).click(),
  ]);
  expect(savedPost.status()).toBe(200);

  const idea = await withPool((pool) =>
    pool.query("select title, body, status from content_idea where id = $1", [ideaId]),
  );
  expect(idea.rows[0]).toMatchObject({ title: marker, body: "handoff body", status: "ready" });
  const promoted = await withPool((pool) =>
    pool.query("select promoted_post_id from content_idea where id = $1", [ideaId]),
  );
  expect(promoted.rows[0].promoted_post_id).toBeTruthy();
  const post = await withPool((pool) =>
    pool.query(
      "select organization_id, status, media_path from post where body = 'handoff body' and organization_id = $1",
      [orgA.id],
    ),
  );
  expect(post.rows[0].status).toBe("draft");
  expect(post.rows[0].media_path).toBe(`${orgA.id}/cs01-fixture.png`);
  const published = await withPool((pool) =>
    pool.query("select count(*) from post where organization_id = $1 and status = 'published'", [orgA.id]),
  );
  expect(Number(published.rows[0].count)).toBe(0);
});

test("another workspace cannot read, edit, or attach foreign records", async ({ page }) => {
  await page.goto("/dashboard");
  const read = await page.request.get(`/api/posts/${postB}`);
  expect(read.status()).toBe(404);
  expect(read.headers()["content-type"]).toContain("application/json");

  const edit = await page.request.patch(`/api/posts/${postB}`, { data: { body: "taken" } });
  expect(edit.status()).toBe(400);
  expect(edit.headers()["content-type"]).toContain("application/json");
  const untouched = await withPool((pool) =>
    pool.query("select body, organization_id from post where id = $1", [postB]),
  );
  expect(untouched.rows[0]).toMatchObject({ body: "CS01 draft B", organization_id: orgB.id });

  const forged = await page.request.post("/api/posts", {
    data: {
      organizationId: orgB.id,
      connectedAccountId: "cs01-account-b",
      body: "forged org",
    },
  });
  expect(forged.status()).toBe(404);
  const absent = await withPool((pool) =>
    pool.query("select count(*) from post where body = 'forged org'"),
  );
  expect(Number(absent.rows[0].count)).toBe(0);

  const foreignMedia = await page.request.post("/api/posts", {
    data: {
      connectedAccountId: "cs01-account-a",
      body: "foreign media",
      mediaPath: `${orgB.id}/cs01-fixture.png`,
      mediaMimeType: "image/png",
    },
  });
  expect(foreignMedia.status()).toBe(400);
  expect((await foreignMedia.json()).error).toContain("Invalid image");
});

test("desktop composer accessibility is recorded", async ({ page }, testInfo) => {
  await openComposer(page);
  await caption(page).fill("CS01 accessibility");
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  console.log(`CS01D-A11Y-DESKTOP ${JSON.stringify(serious.map((item) => item.id))}`);
  await testInfo.attach("composer-a11y", {
    body: JSON.stringify(serious.map((item) => ({ id: item.id, impact: item.impact, nodes: item.nodes.length }))),
    contentType: "application/json",
  });
});
