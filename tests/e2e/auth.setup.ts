import { expect, test as setup } from "./harness";

import { fixturePassword, memberA, ownerA, ownerB } from "../fixtures/cs01-ids";

async function saveSession(page: import("@playwright/test").Page, email: string, file: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(fixturePassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.context().storageState({ path: file });
}

setup("invalid password is shown, then the sign-in limit is reached", async ({ page, request }) => {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(ownerA.email);
  await page.locator('input[name="password"]').fill("not-the-fixture-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator("p[role=alert]")).toHaveText(/invalid/i);

  let limitedAt = 0;
  for (let attempt = 2; attempt <= 5; attempt += 1) {
    const response = await request.post("/api/auth/sign-in/email", {
      data: { email: "cs01-ratelimit@example.test", password: "wrong-password-for-limit" },
    });
    if (response.status() !== 429) continue;
    limitedAt = attempt;
    const body = await response.json();
    expect(JSON.stringify(body).toLowerCase()).toContain("too many");
    const retryAfter = Number(response.headers()["x-retry-after"] ?? response.headers()["retry-after"] ?? 10);
    await page.waitForTimeout(retryAfter * 1000);
    break;
  }
  expect(limitedAt).toBe(4);
});

setup("owner A session", async ({ page }) => {
  await saveSession(page, ownerA.email, "tests/.auth/owner-a.json");
});

setup("member A session", async ({ page }) => {
  await saveSession(page, memberA.email, "tests/.auth/member-a.json");
});

setup("owner B session", async ({ page }) => {
  await saveSession(page, ownerB.email, "tests/.auth/owner-b.json");
});
