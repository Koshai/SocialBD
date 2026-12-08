import { expect, test } from "./harness";

import { ideaA, orgA, orgB, postA } from "../fixtures/cs01-ids";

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
