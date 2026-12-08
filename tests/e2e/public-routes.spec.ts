import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("login page responds and dashboard redirects when signed out", async ({ page }, testInfo) => {
  const login = await page.goto("/login");
  expect(login?.status()).toBe(200);
  await expect(page.getByRole("heading").first()).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("login.png"),
    fullPage: true,
  });

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("login accessibility matches the recorded baseline", async ({ page }) => {
  await page.goto("/login");
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (item) => item.impact === "critical" || item.impact === "serious",
  );
  expect(serious.map((item) => item.id)).toEqual(["color-contrast"]);
  const html = serious[0]?.nodes.map((node) => node.html).join("\n") ?? "";
  expect(html).toContain(">English<");
  expect(html).toContain(">Ora<");
  expect(html).toContain("Create an account");
  expect(html).toContain('type="submit"');
});
