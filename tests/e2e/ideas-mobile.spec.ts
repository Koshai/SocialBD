import AxeBuilder from "@axe-core/playwright";

import { expect, test } from "./harness";

test("mobile Bangla dark Ideas page is characterized", async ({ page, context }, testInfo) => {
  await context.addCookies([
    { name: "socialbd-locale", value: "bn", url: "http://127.0.0.1:3011" },
    { name: "socialbd-theme", value: "dark", url: "http://127.0.0.1:3011" },
  ]);
  await page.goto("/dashboard/ideas");
  await expect(page.locator("html")).toHaveAttribute("lang", "bn");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("main")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("ideas-mobile-bn-dark.png"), fullPage: true });
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  await testInfo.attach("ideas-a11y-bn-dark-mobile", {
    body: JSON.stringify(serious.map((item) => ({ id: item.id, impact: item.impact, nodes: item.nodes.length }))),
    contentType: "application/json",
  });
});
