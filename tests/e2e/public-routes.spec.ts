import AxeBuilder from "@axe-core/playwright";

import { a11yDelta, loginA11yBaseline } from "../fixtures/a11y-login";
import { expect, test } from "./harness";

test("login page responds and dashboard redirects when signed out", async ({ page }, testInfo) => {
  const login = await page.goto("/login");
  expect(login?.status()).toBe(200);
  await page.screenshot({ path: testInfo.outputPath("login.png"), fullPage: true });
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("login accessibility matches the viewport baseline", async ({ page }, testInfo) => {
  await page.goto("/login");
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (item) => item.impact === "critical" || item.impact === "serious",
  );
  const actual = serious.flatMap((violation) =>
    violation.nodes.map((node) => ({
      id: violation.id,
      impact: violation.impact,
      target: node.target.join(" "),
      fg: node.any?.[0]?.data?.fgColor ?? null,
      bg: node.any?.[0]?.data?.bgColor ?? null,
      ratio: node.any?.[0]?.data?.contrastRatio ?? null,
    })),
  );
  const expected = loginA11yBaseline[testInfo.project.name];
  expect(expected, `No baseline for ${testInfo.project.name}`).toBeTruthy();
  const delta = a11yDelta(actual, expected);
  expect(delta, JSON.stringify(actual)).toEqual({ added: [], resolved: [], worsened: [] });
});
