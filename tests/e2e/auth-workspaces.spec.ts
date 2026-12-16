import { createRequire } from "node:module";
import path from "node:path";

import { expect, test } from "./harness";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { ideaA, ideaB, orgA, orgB } from "../fixtures/cs01-ids";

const require = createRequire(path.resolve("packages/db/package.json"));
const { Pool } = require("pg");

async function jsonResponse(
  response: import("@playwright/test").APIResponse,
  status: number,
) {
  expect(response.status()).toBe(status);
  expect(response.headers()["content-type"] ?? "").toContain("application/json");
  return response.json();
}

test("owner can switch workspaces and the other org is not listed for a member file", async ({ page }) => {
  await page.goto("/dashboard");
  const select = page.getByRole("combobox").first();
  await expect(select.locator("option")).toHaveCount(2);
  await select.selectOption({ label: orgB.name });
  await expect(select).toHaveValue(orgB.id);
  await select.selectOption({ label: orgA.name });
  await expect(select).toHaveValue(orgA.id);
});

test("cross-tenant reads are JSON denials", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("combobox").first()).toHaveValue(orgA.id);
  const foreignIdea = await page.request.get(`/api/ideas/${ideaB}`);
  const foreignBody = await jsonResponse(foreignIdea, 404);
  expect(foreignBody.error).toBeTruthy();

  const ownIdea = await page.request.get(`/api/ideas/${ideaA}`);
  const ownBody = await jsonResponse(ownIdea, 200);
  expect(ownBody.idea.id).toBe(ideaA);

  const foreignPost = await page.request.get("/api/posts/cs01-post-b");
  await jsonResponse(foreignPost, 404);

  const gallery = await page.request.get("/api/gallery");
  const galleryBody = await jsonResponse(gallery, 200);
  const ids = galleryBody.images.map((image: { id: string }) => image.id);
  expect(ids).toContain("cs01-gallery-a");
  expect(ids).not.toContain("cs01-gallery-b");
});

test("a forged organization id does not write into the other workspace", async ({ page, browser }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("combobox").first()).toHaveValue(orgA.id);
  const created = await page.request.post("/api/ideas", {
    data: { title: "CS01 forged org probe", body: "fixture", organizationId: orgB.id },
  });
  const createdBody = await jsonResponse(created, 200);
  const id = createdBody.idea.id as string;

  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  try {
    const row = await pool.query("select organization_id from content_idea where id = $1", [id]);
    expect(row.rows[0]?.organization_id).toBe(orgA.id);
    const leaked = await pool.query(
      "select id from content_idea where organization_id = $1 and title = $2",
      [orgB.id, "CS01 forged org probe"],
    );
    expect(leaked.rowCount).toBe(0);
  } finally {
    await pool.end();
  }

  const other = await browser.newContext({ storageState: "tests/.auth/owner-b.json" });
  const otherPage = await other.newPage();
  await otherPage.goto("/dashboard");
  await expect
    .poll(async () => {
      const response = await otherPage.request.get("/api/auth/get-session");
      if (!response.ok()) return "";
      const body = (await response.json()) as {
        session?: { activeOrganizationId?: string | null };
      };
      return body.session?.activeOrganizationId ?? "";
    })
    .toBe(orgB.id);
  const denied = await otherPage.request.get(`/api/ideas/${id}`, { maxRedirects: 0 });
  const type = denied.headers()["content-type"] ?? "";
  expect(denied.status(), type).toBe(404);
  expect(type).toContain("application/json");
  const deniedBody = await denied.json();
  expect(deniedBody.error).toBeTruthy();
  await other.close();
});

test("signed-in navigation reaches Ideas and Create Post", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Ideas" }).click();
  await expect(page).toHaveURL(/\/dashboard\/ideas/);
  await page.getByRole("link", { name: "Create post" }).click();
  await expect(page).toHaveURL(/\/dashboard\/composer/);
});
