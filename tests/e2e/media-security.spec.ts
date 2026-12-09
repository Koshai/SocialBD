import { createRequire } from "node:module";
import path from "node:path";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { orgA, ownerA, postA } from "../fixtures/cs01-ids";
import { expect, test } from "./harness";

const require = createRequire(path.resolve("package.json"));
const { Pool } = require("pg");
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("owner upload, foreign denial, and signed retrieval stay inside the workspace", async ({ page, browser }) => {
  const upload = await page.request.post("/api/media/upload", {
    multipart: { file: { name: "dot.png", mimeType: "image/png", buffer: png } },
  });
  expect(upload.status()).toBe(200);
  const saved = await upload.json();
  expect(saved.mediaPath.startsWith(`${orgA.id}/`)).toBe(true);

  const preview = await page.request.get(saved.previewUrl);
  expect(preview.status()).toBe(200);
  expect(preview.headers()["x-content-type-options"]).toBe("nosniff");
  expect(preview.headers()["content-type"]).toContain("image/png");

  const empty = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  expect(await empty.cookies()).toEqual([]);
  const anonResponse = await empty.request.get(saved.previewUrl, { maxRedirects: 0 });
  expect(anonResponse.status()).toBe(404);
  expect(anonResponse.headers()["content-type"] ?? "").not.toContain("image/");
  const anonPage = await empty.newPage();
  let anonCookie = "missing-request";
  anonPage.on("request", (request) => {
    if (request.url().includes("/api/media/")) anonCookie = request.headers()["cookie"] ?? "";
  });
  const navigated = await anonPage.goto(saved.previewUrl, { waitUntil: "commit" });
  expect(anonCookie).toBe("");
  expect(navigated?.status()).toBe(404);
  await empty.close();

  const ownerPreview = await page.request.get(saved.previewUrl);
  expect(ownerPreview.headers()["cache-control"]).toContain("no-store");

  const ownerB = await browser.newContext({ storageState: "tests/.auth/owner-b.json" });
  const foreign = await ownerB.request.get(saved.previewUrl);
  expect(foreign.status()).toBe(404);
  const attach = await ownerB.request.post("/api/posts", {
    data: {
      body: "foreign media",
      connectedAccountId: "cs01-account-b",
      mediaPath: saved.mediaPath,
      mediaMimeType: "image/png",
    },
  });
  expect(attach.status()).toBe(400);
  await ownerB.close();

  const member = await browser.newContext({ storageState: "tests/.auth/member-a.json" });
  const memberUpload = await member.request.post("/api/media/upload", {
    multipart: { file: { name: "dot.png", mimeType: "image/png", buffer: png } },
  });
  expect(memberUpload.status()).toBe(200);
  await member.close();

  const badMime = await page.request.post("/api/posts", {
    data: {
      body: "bad mime",
      connectedAccountId: "cs01-account-a",
      mediaPath: saved.mediaPath,
      mediaMimeType: "image/jpeg",
    },
  });
  expect(badMime.status()).toBe(400);

  const missing = await page.request.post("/api/posts", {
    data: {
      body: "missing",
      connectedAccountId: "cs01-account-a",
      mediaPath: `${orgA.id}/missing-file.png`,
      mediaMimeType: "image/png",
    },
  });
  expect(missing.status()).toBe(400);

  const junk = await page.request.post("/api/media/upload", {
    multipart: { file: { name: "x.png", mimeType: "image/png", buffer: Buffer.from("not-an-image") } },
  });
  expect(junk.status()).toBe(400);

  const { createSignedMediaUrl } = await import("../../packages/db/src/media-publish-token");
  process.env.BETTER_AUTH_SECRET = acceptanceEnv().BETTER_AUTH_SECRET;
  process.env.NEXT_PUBLIC_APP_URL = `http://127.0.0.1:3011`;
  const signed = createSignedMediaUrl(saved.mediaPath);
  const tokenPath = new URL(signed).pathname;
  const ok = await page.request.get(tokenPath);
  expect(ok.status()).toBe(200);
  expect(ok.headers()["x-content-type-options"]).toBe("nosniff");
  const tampered = await page.request.get(`${tokenPath}x`);
  expect(tampered.status()).toBe(404);
  const expired = createSignedMediaUrl(saved.mediaPath, -1_000);
  expect((await page.request.get(new URL(expired).pathname)).status()).toBe(404);
  const malformed = await page.request.get("/api/media/publish/not-a-token");
  expect(malformed.status()).toBe(404);
  const unsafe = createSignedMediaUrl(`${orgA.id}/../${orgA.id}/dot.png`);
  expect((await page.request.get(new URL(unsafe).pathname)).status()).toBe(404);

  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  const posts = await pool.query("select id from post where body = $1", ["bad mime"]);
  expect(posts.rowCount).toBe(0);
  const before = await pool.query("select body from post where id = $1", [postA]);
  const edit = await page.request.patch(`/api/posts/${postA}`, {
    data: { body: "should-not-stick", mediaPath: saved.mediaPath, mediaMimeType: "image/jpeg" },
  });
  expect(edit.status()).toBe(400);
  const after = await pool.query("select body from post where id = $1", [postA]);
  expect(after.rows[0]?.body).toBe(before.rows[0]?.body);
  await pool.end();
  expect(ownerA.id).toBeTruthy();
});
