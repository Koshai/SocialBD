import AxeBuilder from "@axe-core/playwright";

import { fixturePassword, ownerA } from "../fixtures/cs01-ids";
import { expect, test } from "./harness";

test("mobile Bangla dark Create Post is characterized", async ({ page, context }, testInfo) => {
  await context.addCookies([
    { name: "socialbd-locale", value: "bn", url: "http://127.0.0.1:3011" },
    { name: "socialbd-theme", value: "dark", url: "http://127.0.0.1:3011" },
  ]);
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(ownerA.email);
  await page.locator('input[name="password"]').fill(fixturePassword);
  await page.getByRole("button", { name: /সাইন ইন|Sign in/ }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto("/dashboard/composer");
  await expect(page.locator("html")).toHaveAttribute("lang", "bn");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("main")).toBeVisible();
  const onComposer = page.url().includes("/dashboard/composer");
  console.log(`CS01D-MOBILE-URL ${page.url()}`);
  if (onComposer) {
    await expect(page.getByText("নতুন পোস্ট")).toBeVisible();
  }
  await page.screenshot({ path: testInfo.outputPath("composer-mobile-bn-dark.png"), fullPage: true });
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  console.log(`CS01D-A11Y-MOBILE ${JSON.stringify(serious.map((item) => item.id))}`);
  await testInfo.attach("composer-a11y-bn-dark-mobile", {
    body: JSON.stringify(serious.map((item) => ({ id: item.id, impact: item.impact, nodes: item.nodes.length }))),
    contentType: "application/json",
  });
});
