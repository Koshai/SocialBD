import AxeBuilder from "@axe-core/playwright";

import { orgA } from "../fixtures/cs01-ids";
import { expect, test } from "./harness";

test("mobile Bangla dark Create Post stays on the composer", async ({ page, context }, testInfo) => {
  await context.addCookies([
    { name: "socialbd-locale", value: "bn", url: "http://127.0.0.1:3011" },
    { name: "socialbd-theme", value: "dark", url: "http://127.0.0.1:3011" },
  ]);
  await page.goto("/dashboard");
  await expect(page.getByRole("combobox").first()).toHaveValue(orgA.id);
  await page.goto("/dashboard/composer");
  await expect(page).toHaveURL(/\/dashboard\/composer$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "bn");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByText("নতুন পোস্ট")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: testInfo.outputPath("composer-mobile-bn-dark.png"), fullPage: true });
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  console.log(`CS01E-A11Y-MOBILE ${JSON.stringify(serious.map((item) => item.id))}`);
});
