import { expect, test, type Page } from "@playwright/test";

import { fixturePassword, ideaA, ideaB, memberA, orgA, orgB, ownerA, ownerB, postA } from "../fixtures/cs01-ids";

async function submitLogin(page: Page, email: string, password = fixturePassword) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function signIn(page: Page, email: string) {
  await submitLogin(page, email);
  const signedIn = await page
    .waitForURL(/\/dashboard/, { timeout: 4_000 })
    .then(() => true)
    .catch(() => false);
  if (!signedIn) {
    await page.waitForTimeout(11_000);
    await submitLogin(page, email);
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
  }
}

async function apiStatus(page: Page, path: string, method = "GET", body?: unknown) {
  return page.evaluate(
    async ({ path, method, body }) => {
      const response = await fetch(path, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const text = await response.text();
      return { status: response.status, text };
    },
    { path, method, body },
  );
}

async function chooseWorkspace(page: Page, name: string) {
  const select = page.getByRole("combobox").first();
  await expect(select).toBeVisible();
  await select.selectOption({ label: name });
}

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) => {
    const host = new URL(route.request().url()).hostname;
    if (host !== "127.0.0.1" && host !== "localhost") {
      return route.abort("blockedbyclient");
    }
    return route.continue();
  });
});

test("rejects an incorrect password", async ({ page }) => {
  await submitLogin(page, ownerA.email, "not-the-fixture-password");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText(/invalid|incorrect|password/i).first()).toBeVisible();
});

test("signs in, opens the dashboard, and signs out", async ({ page }) => {
  await signIn(page, ownerA.email);
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("heading").first()).toBeVisible();
  await page.getByRole("button", { name: ownerA.name }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("shows only legitimate workspaces and can switch", async ({ page }) => {
  await signIn(page, ownerA.email);
  await expect(page).toHaveURL(/\/dashboard/);
  const select = page.getByRole("combobox").first();
  await expect(select.locator("option")).toHaveCount(2);
  await expect(select.locator("option", { hasText: orgA.name })).toHaveCount(1);
  await expect(select.locator("option", { hasText: orgB.name })).toHaveCount(1);
  await chooseWorkspace(page, orgB.name);
  await expect(select).toHaveValue(orgB.id);

  await page.context().clearCookies();
  await signIn(page, memberA.email);
  const memberSelect = page.getByRole("combobox").first();
  await expect(memberSelect.locator("option")).toHaveCount(1);
  await expect(memberSelect.locator("option", { hasText: orgA.name })).toHaveCount(1);
  await expect(memberSelect.locator("option", { hasText: orgB.name })).toHaveCount(0);
});

test("navigates to Ideas and Create Post while signed in", async ({ page }) => {
  await signIn(page, ownerA.email);
  await chooseWorkspace(page, orgA.name);
  await page.getByRole("link", { name: "Ideas" }).click();
  await expect(page).toHaveURL(/\/dashboard\/ideas/);
  await page.getByRole("link", { name: "Create post" }).click();
  await expect(page).toHaveURL(/\/dashboard\/composer/);
  await expect(page).not.toHaveURL(/\/login/);
});

test("denies another organization's idea, post, and gallery over HTTP", async ({ page }) => {
  await signIn(page, ownerA.email);
  await chooseWorkspace(page, orgA.name);

  expect((await apiStatus(page, `/api/ideas/${ideaB}`)).status).toBe(404);
  expect((await apiStatus(page, `/api/ideas/${ideaA}`)).status).toBe(200);
  expect((await apiStatus(page, "/api/posts/cs01-post-b")).status).toBe(404);
  const gallery = await apiStatus(page, "/api/gallery");
  expect(gallery.status).toBe(200);
  expect(gallery.text).toContain("cs01-gallery-a");
  expect(gallery.text).not.toContain("cs01-gallery-b");
});

test("ignores a forged organization id and keeps the idea in the active workspace", async ({ page }) => {
  await signIn(page, ownerA.email);
  await chooseWorkspace(page, orgA.name);
  const created = await apiStatus(page, "/api/ideas", "POST", {
    title: "CS01 forged org probe",
    body: "fixture",
    organizationId: orgB.id,
  });
  expect(created.status).toBe(200);
  const createdId = (JSON.parse(created.text) as { idea: { id: string } }).idea.id;
  expect((await apiStatus(page, `/api/ideas/${createdId}`)).status).toBe(200);

  await page.context().clearCookies();
  await signIn(page, ownerB.email);
  await chooseWorkspace(page, orgB.name);
  expect((await apiStatus(page, `/api/ideas/${createdId}`)).status).toBe(404);
});

test("a member cannot approve a draft", async ({ page }) => {
  await signIn(page, memberA.email);
  await expect(page.getByRole("combobox").first()).toHaveValue(orgA.id);
  await expect
    .poll(async () => (await apiStatus(page, `/api/ideas/${ideaA}`)).status)
    .toBe(200);
  const response = await apiStatus(page, `/api/posts/${postA}/approve`, "POST");
  expect(response.status).toBe(403);
  expect(response.text).toContain("admins");
});

test("the browser cannot call an external host", async ({ page }) => {
  await page.goto("/login");
  const blocked = await page.evaluate(async () => {
    try {
      await fetch("https://example.com");
      return false;
    } catch {
      return true;
    }
  });
  expect(blocked).toBe(true);
});
